const express = require('express')
const cors = require('cors')
const dotenv = require('dotenv')
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
dotenv.config();
const app = express()
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const uri = `${process.env.DB_URI}`

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    // await client.connect();
    const tuoristdb = client.db('TUORISTDB');
    const usersCollection = tuoristdb.collection('users');
    const storiesCollection = tuoristdb.collection('stories');
    const packagesCollection = tuoristdb.collection('packages');
    const guideCollection = tuoristdb.collection('applications');


    // GET /users?search=halim&role=guide
    app.get('/users', async (req, res) => {
      const search = req.query.search || "";
      const role = req.query.role;

      const query = {
        $or: [
          { displayName: { $regex: search, $options: "i" } },
          { email: { $regex: search, $options: "i" } }
        ]
      };

      if (role && role !== "all") {
        query.role = role;
      }

      const result = await usersCollection.find(query).toArray();
      res.send(result);
    });


    app.post('/users', async (req, res) => {
      const email = req.body.email;

      const userExists = await usersCollection.findOne({ email });

      if (userExists) {
        return res.status(200).send({ message: 'user already exists', inserted: false })
      }
      const user = req.body;

      const result = await usersCollection.insertOne(user);
      res.send(result);

    })

    /////////////////


    app.get("/stories", async (req, res) => {
      const stories = await storiesCollection.find().toArray();
      res.send(stories);
    });


    app.post("/stories", async (req, res) => {
      const story = req.body;
      const result = await storiesCollection.insertOne(story);
      res.send(result);
    });

    app.delete("/stories/:id", async (req, res) => {
      const id = req.params.id;
      const result = await storiesCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    //////////////

    app.get('/packages', async (req, res) => {
      const result = await packagesCollection.find().toArray();
      res.send(result);
    })

    app.post('/packages', async (req, res) => {
      const data = req.body;
      const result = await packagesCollection.insertOne(data);
      res.send(result);
    });

    app.get('/packages/:id', async (req, res) => {
      const id = req.params.id;
      const result = await packagesCollection.findOne({ _id: new ObjectId(id) });
      res.send(result);
    })

    /////////////

    app.post('/applications', async (req, res) => {
      const data = req.body;
      const result = await guideCollection.insertOne(data);
      res.send(result);
    })

    app.get('/applications', async (req, res) => {
      const result = await guideCollection.find().toArray();
      res.send(result)
    })

    // await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);


app.get('/', (req, res) => {
  res.send('Hello World!')
})

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})